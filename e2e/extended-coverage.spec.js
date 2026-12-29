// @ts-check
import { test, expect } from '@playwright/test';
import { testAccountCreds } from './helpers/auth.js';
import { dismissPreGameIfVisible } from './helpers/games.js';

const creds = testAccountCreds();
const describeCov = creds ? test.describe : test.describe.skip;

describeCov('VPS — pokrycie interakcji', () => {
  test.describe.configure({ mode: 'serial', timeout: 90_000 });

  test('Strefa gier — ranking i losówki', async ({ page }) => {
    await page.goto('/Games');
    await page.getByRole('button', { name: 'Ranking' }).click();
    await expect(page.getByText(/Rankingi graczy|Tablica wyników multiplayer/i).first()).toBeVisible({
      timeout: 25_000,
    });
    await page.getByRole('button', { name: 'Losowe' }).click();
    await expect(page.getByText(/Koło fortuny|Koło Fortuny|Zdrapka/i).first()).toBeVisible({ timeout: 20_000 });
  });

  test('Gry solo — otwarcie gry i powrót', async ({ page }) => {
    await page.goto('/Games');
    await page.getByRole('button', { name: 'Gry solo' }).click();
    const soloCard = page
      .locator('.cursor-pointer')
      .filter({ has: page.getByText('Zagraj', { exact: true }) })
      .first();
    await soloCard.click({ timeout: 25_000 });
    await dismissPreGameIfVisible(page);
    await expect(page.getByRole('button', { name: /Wróć do listy gier/i })).toBeVisible({ timeout: 25_000 });
    await page.getByRole('button', { name: /Wróć do listy gier/i }).click();
    await expect(page.getByRole('heading', { name: /Strefa gier/ })).toBeVisible({ timeout: 20_000 });
  });

  test('Centrum finansowe — zakładka historii', async ({ page }) => {
    await page.goto('/FinancialCenter');
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/produktach finansowych/i, {
      timeout: 25_000,
    });
    const cashbackBridge = page.getByTestId('financial-cashback-bridge');
    await expect(cashbackBridge).toBeVisible({ timeout: 20_000 });
    await expect(cashbackBridge.getByText(/Cashback ze sklepów internetowych/i)).toBeVisible();
    await page.getByRole('tab', { name: /^Historia/i }).click();
    await expect(
      page.getByText(/Brak transakcji|transakcj|Łącznie|Potwierdzone|Oczekujące|netPunkt/i).first(),
    ).toBeVisible({ timeout: 20_000 });
  });

  test('Offerwall — widok programów lub pusty stan', async ({ page }) => {
    await page.goto('/Offerwall');
    await expect(page.getByRole('heading', { name: 'Offerwall' })).toBeVisible({ timeout: 25_000 });
    const cashbackBridge = page.getByTestId('offerwall-cashback-bridge');
    await expect(cashbackBridge).toBeVisible({ timeout: 20_000 });
    await expect(cashbackBridge.getByText(/Cashback ze sklepów/i)).toBeVisible();
    await expect(page.getByText(/Programy partnerskie|Brak aktywnych programów/i).first()).toBeVisible({
      timeout: 25_000,
    });
  });

  test('Kontakt — formularz wiadomości', async ({ page }) => {
    await page.goto('/Contact');
    await expect(page.getByRole('heading', { name: 'Kontakt' })).toBeVisible({ timeout: 25_000 });
    await expect(page.getByPlaceholder(/Opisz szczegółowo/i)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Wyślij wiadomość' })).toBeVisible();
  });

  test('Program poleceń — link polecający', async ({ page }) => {
    await page.goto('/Referrals');
    await expect(page.getByText('Twój link polecający')).toBeVisible({ timeout: 25_000 });
  });

  test('PaidShop — dostępny lub wyłączony', async ({ page }) => {
    await page.goto('/PaidShop');
    const disabled = page.getByRole('heading', { name: 'Sklep niedostępny' });
    const enabled = page.getByRole('heading').first();
    await expect(disabled.or(enabled)).toBeVisible({ timeout: 25_000 });
  });

  test('Subskrypcje reklamodawcy — plan lub CTA', async ({ page }) => {
    await page.goto('/AdvertiserSubscriptions');
    await expect(
      page
        .getByRole('heading', { name: /Subskrypcje i faktury|Brak aktywnej subskrypcji/i })
        .first(),
    ).toBeVisible({ timeout: 25_000 });
  });

  test('Misje — nagłówek i treść (misje lub pusty stan)', async ({ page }) => {
    await page.goto('/Missions');
    await expect(page.getByRole('heading', { name: 'Misje' })).toBeVisible({ timeout: 25_000 });
    await expect(page.getByText('Wykonuj zadania i zdobywaj dodatkowe punkty')).toBeVisible({ timeout: 15_000 });
    const withDaily = page.getByRole('heading', { name: 'Misje dzienne', level: 2 });
    const empty = page.getByRole('heading', { name: 'Brak dostępnych misji', level: 3 });
    await expect(withDaily.or(empty)).toBeVisible({ timeout: 20_000 });
  });

  test('Turnieje — widok listy', async ({ page }) => {
    await page.goto('/Tournaments');
    await expect(page.getByRole('heading').first()).toBeVisible({ timeout: 25_000 });
    await expect(page.getByText(/turniej|brak|nadchodząc/i).first()).toBeVisible({ timeout: 20_000 });
  });
});

describeCov('VPS — reset hasła (gość)', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('ResetPassword ładuje ekran odzyskiwania', async ({ page }) => {
    await page.goto('/ResetPassword');
    await expect(page.getByText('Ustaw nowe hasło')).toBeVisible({ timeout: 25_000 });
    await expect(
      page.getByText(/Weryfikacja linku|Nowe hasło/).first(),
    ).toBeVisible({ timeout: 15_000 });
  });
});