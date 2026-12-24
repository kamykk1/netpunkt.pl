// @ts-check
import { test, expect } from '@playwright/test';

test.describe('Smoke netpunkt.pl', () => {
  test('strona główna ładuje tytuł i markę', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/netpunkt/i);
    await expect(page.getByText('netpunkt.pl', { exact: false }).first()).toBeVisible();
  });

  test('strona logowania', async ({ browser }) => {
    // Bez ciasteczek sesji — przy storageState z setupu /login przekierowuje na Dashboard.
    const guest = await browser.newContext();
    const page = await guest.newPage();
    try {
      await page.goto('/login');
      await expect(page.getByText('Zaloguj się').first()).toBeVisible({ timeout: 15_000 });
      await expect(page.locator('input[type="email"], input[name="email"]').first()).toBeVisible();
    } finally {
      await guest.close();
    }
  });

  test('mapa routingu — gry (publiczna sekcja)', async ({ page }) => {
    await page.goto('/Games');
    await expect(page.getByText(/gra|strefa/i).first()).toBeVisible({ timeout: 15_000 });
  });
});