// @ts-check
import { test, expect } from '@playwright/test';
import { testAccountCreds } from './helpers/auth.js';
import { ensureAdminPanel, openAdminSidebarTab } from './helpers/admin.js';

const creds = testAccountCreds();
const describeFlows = creds ? test.describe : test.describe.skip;

describeFlows('VPS — przepływy użytkownika', () => {
  test.describe.configure({ mode: 'serial', timeout: 90_000 });

  test('Dashboard — zakładki statystyk i partnerów', async ({ page }) => {
    await page.goto('/Dashboard');
    await expect(page.getByRole('heading', { name: /Witaj,/ })).toBeVisible({ timeout: 25_000 });
    await page.getByRole('tab', { name: /Statystyki/ }).click();
    await expect(page.getByText(/postęp|punkty|wykres|historia/i).first()).toBeVisible({ timeout: 20_000 });
    await page.getByRole('tab', { name: /Mapa zasięgu/ }).click();
    await expect(page.getByText(/zasięg|mapa|region/i).first()).toBeVisible({ timeout: 20_000 });
    await page.getByRole('tab', { name: /Transakcje partnerskie/ }).click();
    await expect(page.getByText(/transakcj|partner|brak/i).first()).toBeVisible({ timeout: 20_000 });
  });

  test('Zarabiaj punkty — filtry typów reklam', async ({ page }) => {
    await page.goto('/EarnAds');
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/Oglądaj reklamy|Zarabiaj/i, {
      timeout: 25_000,
    });
    await page.getByRole('tab', { name: /PTC/i }).click();
    await page.getByRole('tab', { name: /PTR/i }).click();
    await page.getByRole('tab', { name: /PTV/i }).click();
    await expect(page.getByText(/reklam|dostępn|dzisiaj|brak/i).first()).toBeVisible({ timeout: 20_000 });
  });

  test('Wypłaty — saldo i modal (bez wysyłki)', async ({ page }) => {
    await page.goto('/Payments');
    await expect(page.getByRole('heading', { name: 'Wypłaty' })).toBeVisible({ timeout: 25_000 });
    await expect(page.getByText('Dostępne punkty')).toBeVisible();
    const withdraw = page.getByRole('button', { name: /Wypłać środki/i });
    await expect(withdraw).toBeVisible();
    if (await withdraw.isEnabled()) {
      await withdraw.click();
      await expect(page.getByRole('dialog').or(page.getByText(/wypłat|kwot|konto/i).first())).toBeVisible({
        timeout: 15_000,
      });
      await page.keyboard.press('Escape');
    }
  });

  test('Historia punktów — lista lub pusty stan', async ({ page }) => {
    await page.goto('/PointsHistory');
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/Pełna historia|transakcji/i, {
      timeout: 25_000,
    });
    await expect(page.getByText(/wpis|historia|brak|transakcj/i).first()).toBeVisible({ timeout: 20_000 });
  });

  test('Sklep z nagrodami — katalog', async ({ page }) => {
    await page.goto('/Shop');
    await expect(page.getByRole('heading', { name: 'Sklep z nagrodami' })).toBeVisible({ timeout: 25_000 });
    await expect(page.getByText(/nagrod|produkt|katalog|brak/i).first()).toBeVisible({ timeout: 20_000 });
  });

  test('Konkursy — lista i nagłówek', async ({ page }) => {
    await page.goto('/Contests');
    await expect(page.getByRole('heading').first()).toBeVisible({ timeout: 25_000 });
    await expect(page.getByText(/konkurs|losowanie|zgłos|brak/i).first()).toBeVisible({ timeout: 20_000 });
  });

  test('Profil — sekcja danych i ustawień', async ({ page }) => {
    await page.goto('/Profile');
    await expect(page.getByRole('heading', { name: 'Profil', level: 1 })).toBeVisible({ timeout: 25_000 });
    await expect(page.getByText('Dane konta', { exact: true })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(creds.email).first()).toBeVisible();
    await expect(page.locator('input, textarea').first()).toBeVisible({ timeout: 15_000 });
  });
});

describeFlows('VPS — admin (szybkie głębokie)', () => {
  test.describe.configure({ mode: 'serial', timeout: 90_000 });

  test('Poradniki admina — treść dokumentacji', async ({ page }) => {
    const ok = await ensureAdminPanel(page);
    test.skip(!ok, 'Brak panelu admina');
    await openAdminSidebarTab(page, 'Poradniki admina');
    await expect(page.getByText(/poradnik|dokumentac|SystemPartnerski|afiliac/i).first()).toBeVisible({
      timeout: 25_000,
    });
  });

  test('Szablony e-mail — lista szablonów', async ({ page }) => {
    const ok = await ensureAdminPanel(page);
    test.skip(!ok, 'Brak panelu admina');
    await openAdminSidebarTab(page, 'Szablony e-mail');
    await expect(page.getByText(/szablon|e-mail|temat|treść/i).first()).toBeVisible({ timeout: 25_000 });
  });
});