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

    test('landing — skróty mobilne do Strefy gier', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto('/');
      await page
        .getByRole('navigation', { name: /Szybkie centra/i })
        .getByRole('link', { name: /Strefa gier/i })
        .click();
      await expect(page.getByRole('heading', { name: /Strefa gier/i })).toBeVisible({ timeout: 20_000 });
    });

    test('landing — kafelek karuzeli Strefa gier', async ({ page }) => {
      await page.goto('/');
      const gamesTile = page.getByRole('link', { name: /Strefa gier/i }).filter({ hasText: 'Przejdź' });
      await expect(gamesTile.first()).toBeVisible({ timeout: 20_000 });
      await gamesTile.first().click();
      await expect(page.getByRole('heading', { name: /Strefa gier/i })).toBeVisible({ timeout: 20_000 });
    });

    test('publiczna strona gry /Gra/chess', async ({ page }) => {
      await page.goto('/Gra/chess');
      await expect(page.getByRole('heading', { name: /Szachy/i })).toBeVisible({ timeout: 15_000 });
      await expect(page.getByRole('link', { name: /Zaloguj się i graj/i })).toBeVisible();
    });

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
    await expect(page.getByText(/Lobby — pokoje czekające/i)).toBeVisible({ timeout: 15_000 });
  });
});