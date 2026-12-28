// @ts-check
import { test, expect } from '@playwright/test';
import { testAccountCreds } from './helpers/auth.js';

const creds = testAccountCreds();
const describeNav = creds ? test.describe : test.describe.skip;

describeNav('VPS — nawigacja layoutu', () => {
  test.describe.configure({ mode: 'serial', timeout: 90_000 });

  test('Header — Centrum finansowe i saldo punktów', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/Dashboard');
    await page.getByRole('link', { name: /Centrum finansowe/i }).first().click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/produktach finansowych/i, {
      timeout: 25_000,
    });
    await page.goto('/Dashboard');
    await page.locator('header a[href="/PointsHistory"]').click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/Pełna historia|transakcji/i, {
      timeout: 25_000,
    });
  });

  test('Menu użytkownika — Strefa gier i Battle Pass', async ({ page }) => {
    await page.goto('/Dashboard');
    await page.locator('header button.rounded-full').first().click();
    await page.getByRole('menuitem', { name: 'Strefa gier' }).click();
    await expect(page.getByRole('heading', { name: /Strefa gier/ })).toBeVisible({ timeout: 25_000 });
    await page.locator('header button.rounded-full').first().click();
    await page.getByRole('menuitem', { name: 'Battle Pass' }).click();
    await expect(
      page.getByRole('heading', { name: /Battle Pass|Brak aktywnego Battle Pass/i }).first(),
    ).toBeVisible({ timeout: 25_000 });
  });

  test('Menu użytkownika — Offerwall i Katalog nagród', async ({ page }) => {
    await page.goto('/Dashboard');
    await page.locator('header button.rounded-full').first().click();
    await page.getByRole('menuitem', { name: 'Offerwall (CPA)' }).click();
    await expect(page.getByRole('heading', { name: 'Offerwall' })).toBeVisible({ timeout: 25_000 });
    await page.locator('header button.rounded-full').first().click();
    await page.getByRole('menuitem', { name: 'Katalog nagród' }).click();
    await expect(page.getByRole('heading', { name: 'Sklep z nagrodami' })).toBeVisible({ timeout: 25_000 });
  });

  test('Stopka — Ranking i Kontakt', async ({ page }) => {
    await page.goto('/Dashboard');
    const footer = page.locator('footer');
    await footer.getByRole('link', { name: 'Ranking', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Ranking Sezonowy' })).toBeVisible({ timeout: 25_000 });
    await page.goto('/Dashboard');
    await footer.getByRole('link', { name: 'Kontakt', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Kontakt' })).toBeVisible({ timeout: 25_000 });
  });

  test('Logo — powrót na Dashboard', async ({ page }) => {
    await page.goto('/Contact');
    await page.locator('header').getByRole('link', { name: /netpunkt/i }).first().click();
    await expect(page.getByRole('heading', { name: /Witaj,/ })).toBeVisible({ timeout: 25_000 });
  });
});