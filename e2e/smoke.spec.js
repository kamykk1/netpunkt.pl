// @ts-check
import { test, expect } from '@playwright/test';

test.describe('Smoke netpunkt.pl', () => {
  test('strona główna ładuje tytuł i markę', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/netpunkt/i);
    await expect(page.getByText('netpunkt.pl', { exact: false }).first()).toBeVisible();
  });

  test.describe('jako gość', () => {
    test.use({ storageState: { cookies: [], origins: [] } });

    test('strona logowania', async ({ page }) => {
      await page.goto('/login');
      await expect(page).toHaveURL(/\/login/, { timeout: 20_000 });
      await expect(page.locator('input[type="password"]').first()).toBeVisible({ timeout: 25_000 });
      await expect(page.getByRole('button', { name: /Zaloguj się/i })).toBeVisible();
    });
  });

  test('mapa routingu — gry (publiczna sekcja)', async ({ page }) => {
    await page.goto('/Games');
    await expect(page.getByRole('heading', { name: /Strefa gier/i })).toBeVisible({ timeout: 15_000 });
  });
});