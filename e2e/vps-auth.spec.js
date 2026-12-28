// @ts-check
import { test, expect } from '@playwright/test';
import { testAccountCreds } from './helpers/auth.js';

const creds = testAccountCreds();
const describeAuth = creds ? test.describe : test.describe.skip;

describeAuth('VPS — zalogowany użytkownik (konto testowe)', () => {
  test.describe.configure({ mode: 'serial' });

  test('panel użytkownika (Dashboard)', async ({ page }) => {
    await page.goto('/Dashboard');
    await expect(page.getByRole('heading', { name: /Witaj,/ })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(/Oglądaj reklamy i zbieraj/i)).toBeVisible({ timeout: 15_000 });
  });

  test('profil — Moje dane', async ({ page }) => {
    await page.goto('/Profile');
    await expect(page.getByRole('heading', { name: 'Profil', level: 1 })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(/Sekcja:\s*Dane/i)).toBeVisible({ timeout: 15_000 });
    // CardTitle renderuje się jako <div>, nie heading
    await expect(page.getByText('Dane konta', { exact: true })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(creds.email).first()).toBeVisible({ timeout: 15_000 });
  });

  test('gry — strefa po zalogowaniu', async ({ page }) => {
    await page.goto('/Games');
    await expect(page.getByRole('heading', { name: /Strefa gier/i })).toBeVisible({ timeout: 20_000 });
  });

  test('centrum finansowe ładuje się', async ({ page }) => {
    await page.goto('/FinancialCenter');
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/produktach finansowych/i, {
      timeout: 25_000,
    });
  });

  test('panel admina — dostęp zgodny z rolą konta', async ({ page }) => {
    await page.goto('/AdminPanel');
    const adminNav = page.getByRole('navigation', { name: 'Nawigacja panelu administracyjnego' });
    const denied = page.getByRole('heading', { name: 'Brak dostępu' });

    const sawAdmin = await adminNav
      .waitFor({ state: 'visible', timeout: 25_000 })
      .then(() => true)
      .catch(() => false);

    if (sawAdmin) {
      await expect(page.getByText('Menu administracji')).toBeVisible();
      await adminNav.getByRole('button', { name: 'Użytkownicy', exact: true }).click();
      await expect(page.getByPlaceholder('Szukaj...').first()).toBeVisible({ timeout: 20_000 });
      await expect(page.getByText(/\(\d+\)/).first()).toBeVisible();
      return;
    }

    await expect(denied).toBeVisible({ timeout: 10_000 });
    test.info().annotations.push({
      type: 'info',
      description:
        'Konto nie ma roli admin/moderator — sprawdzono tylko komunikat o braku dostępu. Użyj konta z uprawnieniami, aby przetestować panel admina.',
    });
  });
});