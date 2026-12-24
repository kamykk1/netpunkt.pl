// @ts-check
import { test, expect } from '@playwright/test';
import { loginWithPassword, testAccountCreds } from './helpers/auth.js';
import { ensureAdminPanel, openAdminSidebarTab } from './helpers/admin.js';

const creds = testAccountCreds();

/** Sidebar label → asercja (h2 lub unikalny tekst treści). */
const ADMIN_TABS = [
  { button: 'Start', assert: /Mapa panelu administracyjnego/ },
  { button: 'Kontakt', assert: /Wiadomości i zgłoszenia|Zgłoszenia z Gier/ },
  { button: 'Zamówienia nagród', assert: 'Zamówienia nagród' },
  { button: 'Użytkownicy', assert: /Użytkownicy Free|Użytkownicy \(\d+\)/ },
  { button: 'Reklamodawcy', assert: /Reklamodawcy \(\d+\)|Reklamodawcy/ },
  { button: 'Wypłaty punktów', assert: /Wypłaty|oczekujące/i },
  { button: 'Harmonogram wypłat', assert: /Harmonogram|wypłat/i },
  { button: 'Historia transakcji', assert: /Historia transakcji|transakcj/i },
  { button: 'Faktury', assert: /Faktur/i },
  { button: 'Subskrypcje', assert: /Subskrypcj|reklamodawc/i },
  { button: 'Antyfraud', assert: /Wykryte zagrożenia|Brak wykrytych/i },
  { button: 'Ustawienia', assert: /Aktualizacja aplikacji \(VPS\)|Ustawienia/i },
  { button: 'Programy partnerskie', assert: /Programy partnerskie|partnersk/i },
  { button: 'Reguły CF (kwoty)', assert: /Centrum finansowe|reguł|punktów/i },
  { button: 'Afiliacja — sklep', assert: /Afiliac|import|sklep/i },
  { button: 'Cashback i kupony', assert: /Cashback|kupon/i },
  { button: 'Sklep nagród (admin)', assert: /Sklep|nagród|katalog/i },
  { button: 'Offerwall', assert: /Offerwall|offer/i },
  { button: 'Reklamy PTV/PTR', assert: /Reklam|PTV|PTR/i },
  { button: 'Kampanie e-mail', assert: /Kampani|e-mail|mail/i },
  { button: 'Szablony e-mail', assert: /Szablon|e-mail/i },
  { button: 'Konkursy', assert: /Konkurs/i },
  { button: 'Turnieje sponsorowane', assert: /Turniej|sponsor/i },
  { button: 'Analityka gier', assert: /Analityka|gier|multiplayer/i },
  { button: 'Koło fortuny', assert: /Koło|fortun/i },
  { button: 'Codzienny bonus', assert: /Codzienny|bonus|streak/i },
  { button: 'Rekrutacja', assert: /Rekrutac|ofert pracy/i },
  { button: 'Poradniki admina', assert: /Poradnik|dokumentac/i },
];

const describeAdmin = creds ? test.describe : test.describe.skip;

describeAdmin('VPS — panel admina (zakładki)', () => {
  test.describe.configure({ mode: 'serial', timeout: 90_000 });

  test.beforeEach(async ({ page }) => {
    await loginWithPassword(page, creds.email, creds.password);
  });

  test('dostęp do panelu administratora', async ({ page }) => {
    const ok = await ensureAdminPanel(page);
    test.skip(!ok, 'Konto bez uprawnień admin/moderator');
  });

  for (const { button, assert } of ADMIN_TABS) {
    test(`zakładka: ${button}`, async ({ page }) => {
      const ok = await ensureAdminPanel(page);
      test.skip(!ok, 'Brak panelu admina');

      await openAdminSidebarTab(page, button);

      const locator =
        typeof assert === 'string'
          ? page.getByText(assert, { exact: false }).first()
          : page.getByText(assert).first();

      await expect(locator).toBeVisible({ timeout: 35_000 });
    });
  }
});