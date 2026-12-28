// @ts-check
import { test, expect } from '@playwright/test';
import { testAccountCreds } from './helpers/auth.js';
import { ensureAdminPanel } from './helpers/admin.js';

const creds = testAccountCreds();
const describeDeep = creds ? test.describe : test.describe.skip;

describeDeep('VPS — głębsze interakcje', () => {
  test.describe.configure({ mode: 'serial', timeout: 90_000 });

  test('Gry multiplayer — dialog zasad', async ({ page }) => {
    await page.goto('/Games');
    await page.getByRole('button', { name: 'Zagraj z innymi' }).click();
    await page.getByRole('button', { name: 'Zasady' }).first().click({ timeout: 25_000 });
    await expect(page.getByRole('dialog')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/Skrót zasad|zasad obowiązujących/i)).toBeVisible();
    await page.getByRole('button', { name: 'Zamknij' }).click();
    await expect(page.getByRole('dialog')).toBeHidden({ timeout: 10_000 });
  });

  test('Profil — sekcja Znajomi', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/Profile');
    const profileNav = page.getByRole('navigation', { name: 'Nawigacja profilu' });
    if (await profileNav.isVisible({ timeout: 5000 }).catch(() => false)) {
      await profileNav.getByRole('button', { name: 'Znajomi' }).click();
    } else {
      await page.locator('#profile-section-select').selectOption('friends');
    }
    await expect(page.getByText(/Znajomi \(|Brak znajomych/i).first()).toBeVisible({ timeout: 20_000 });
  });

  test('Profil — hash #friends', async ({ page }) => {
    await page.goto('/Profile#friends');
    await expect(page.getByText(/Sekcja:\s*Znajomi/i)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/Znajomi \(|Brak znajomych/i).first()).toBeVisible({ timeout: 15_000 });
  });

  test('Ranking sezonowy — ligi', async ({ page }) => {
    await page.goto('/Ranking');
    await expect(page.getByRole('heading', { name: 'Ranking Sezonowy' })).toBeVisible({ timeout: 25_000 });
    await expect(page.getByText(/\d+ graczy/).first()).toBeVisible({ timeout: 20_000 });
  });

  test('Katalog nagród — wyszukiwarka', async ({ page }) => {
    await page.goto('/RewardsCatalog');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 25_000 });
    await expect(page.getByPlaceholder('Szukaj nagrody...')).toBeVisible();
  });

  test('Centrum finansowe — szczegóły oferty (jeśli są produkty)', async ({ page }) => {
    await page.goto('/FinancialCenter');
    await page.getByRole('tab', { name: 'Oferty finansowe', exact: true }).click();
    const details = page.getByRole('button', { name: 'Szczegóły' }).first();
    if ((await details.count()) === 0) {
      await expect(page.getByText(/Brak ofert|Oferty finansowe|kategor/i).first()).toBeVisible({ timeout: 20_000 });
      return;
    }
    await details.click();
    await expect(page.getByRole('dialog')).toBeVisible({ timeout: 15_000 });
    await page.keyboard.press('Escape');
  });

  test('CashbackStore — slug z listy (gdy jest sklep)', async ({ page }) => {
    await page.goto('/Cashback');
    const storeLink = page.locator('a[href*="CashbackStore?id="]').first();
    if ((await storeLink.count()) === 0) {
      test.info().annotations.push({ type: 'info', description: 'Brak sklepów w katalogu — pominięto deep link.' });
      return;
    }
    const href = await storeLink.getAttribute('href');
    const idMatch = href?.match(/id=([^&]+)/);
    expect(idMatch?.[1]).toBeTruthy();
    await page.goto(`/CashbackStore?id=${idMatch[1]}`);
    await expect(page.getByRole('heading').first()).toBeVisible({ timeout: 25_000 });
    await expect(page.getByText('Nie podano sklepu')).toBeHidden();
  });

  test('Header admin — szybki link (gdy widoczny)', async ({ page }) => {
    await page.goto('/Dashboard');
    const adminLink = page.getByRole('link', { name: 'Admin', exact: true });
    if ((await adminLink.count()) === 0) {
      test.info().annotations.push({ type: 'info', description: 'Brak przycisku Admin w headerze.' });
      return;
    }
    await adminLink.click();
    await expect(
      page.getByRole('navigation', { name: 'Nawigacja panelu administracyjnego' }),
    ).toBeVisible({ timeout: 25_000 });
  });

  test('Admin — start mapy panelu po wejściu', async ({ page }) => {
    const ok = await ensureAdminPanel(page);
    test.skip(!ok, 'Brak panelu admina');
    await expect(page.getByText('Mapa panelu administracyjnego')).toBeVisible({ timeout: 20_000 });
  });
});

describeDeep('VPS — landing (gość)', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('strona startowa — treść hero', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText(/Graj w gry|netpunkty|Zarejestruj/i).first()).toBeVisible({ timeout: 25_000 });
  });
});