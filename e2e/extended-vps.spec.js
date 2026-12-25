// @ts-check
import { test, expect } from '@playwright/test';
import { testAccountCreds } from './helpers/auth.js';
import { ensureAdminPanel } from './helpers/admin.js';

const creds = testAccountCreds();
const describeExt = creds ? test.describe : test.describe.skip;

describeExt('VPS — scenariusze rozszerzone', () => {
  test.describe.configure({ mode: 'serial', timeout: 90_000 });

  test('Strefa gier — lobby i zakładki', async ({ page }) => {
    await page.goto('/Games');
    await expect(page.getByRole('heading', { name: /Strefa gier/ })).toBeVisible({ timeout: 25_000 });
    await page.getByRole('button', { name: 'Zagraj z innymi' }).click();
    await expect(page.getByText(/szachy|literaki|domino|multi/i).first()).toBeVisible({ timeout: 20_000 });
    await page.getByRole('button', { name: 'Gry solo' }).click();
    await expect(page.getByText(/solo|pasjans|saper/i).first()).toBeVisible({ timeout: 20_000 });
  });

  test('Gry — dialog tworzenia pokoju (multiplayer)', async ({ page }) => {
    await page.goto('/Games');
    await page.getByRole('button', { name: 'Zagraj z innymi' }).click();
    await page.getByText('Utwórz pokój').first().click({ timeout: 25_000 });
    const preGame = page.getByRole('button', { name: 'Zagraj!' });
    if (await preGame.isVisible({ timeout: 8000 }).catch(() => false)) {
      await preGame.click();
    }
    await expect(page.getByRole('dialog').getByRole('heading', { name: 'Utwórz nową grę' })).toBeVisible({
      timeout: 20_000,
    });
  });

  test('Panel reklamodawcy lub rejestracja', async ({ page }) => {
    await page.goto('/AdvertiserPanel');
    const advertiserUi = page.getByRole('heading', { name: /Panel Reklamodawcy|Kampani/i });
    await expect(advertiserUi.first()).toBeVisible({ timeout: 25_000 });
  });

  test('Rejestracja reklamodawcy — formularz startowy', async ({ page }) => {
    await page.goto('/AdvertiserRegister');
    await expect(page.getByRole('heading').first()).toBeVisible({ timeout: 25_000 });
    await expect(page.getByText(/plan|reklamodawc|rejestrac/i).first()).toBeVisible();
  });

  test('Cashback — katalog i opcjonalnie sklep z listy', async ({ page }) => {
    await page.goto('/Cashback');
    await expect(page.getByText(/Katalog sklepów/i)).toBeVisible({ timeout: 25_000 });
    const storeLink = page.locator('a[href*="CashbackStore"]').first();
    if ((await storeLink.count()) > 0) {
      await storeLink.click();
      await expect(page.getByRole('heading').first()).toBeVisible({ timeout: 25_000 });
    }
  });

  test('Powiadomienia — centrum (dzwonek)', async ({ page }) => {
    await page.goto('/Dashboard');
    await page.locator('button:has(svg.lucide-bell)').first().click({ timeout: 20_000 });
    await expect(page.getByRole('heading', { name: 'Powiadomienia', exact: true })).toBeVisible({
      timeout: 15_000,
    });
  });

  test('Moderator — banery gier', async ({ page }) => {
    await page.goto('/AdminBanners');
    if (await page.getByRole('heading', { name: 'Brak dostępu' }).isVisible({ timeout: 5000 }).catch(() => false)) {
      test.skip(true, 'Brak uprawnień moderatora');
    }
    await expect(page.getByRole('heading', { name: /Bannery pre-game/i })).toBeVisible({ timeout: 25_000 });
  });

  test('Moderator — osiągnięcia', async ({ page }) => {
    await page.goto('/AdminAchievements');
    if (await page.getByRole('heading', { name: 'Brak dostępu' }).isVisible({ timeout: 5000 }).catch(() => false)) {
      test.skip(true, 'Brak uprawnień moderatora');
    }
    await expect(page.getByRole('heading').first()).toBeVisible({ timeout: 25_000 });
  });

  test('Admin — widok ustawień z aktualizatorem VPS', async ({ page }) => {
    const ok = await ensureAdminPanel(page);
    test.skip(!ok, 'Brak panelu admina');
    await page.getByRole('navigation', { name: 'Nawigacja panelu administracyjnego' })
      .getByRole('button', { name: 'Ustawienia', exact: true })
      .click();
    await expect(page.getByText('Aktualizacja aplikacji (VPS)')).toBeVisible({ timeout: 20_000 });
  });
});