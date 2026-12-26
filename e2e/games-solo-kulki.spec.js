// @ts-check
import { test, expect } from '@playwright/test';
import { testAccountCreds } from './helpers/auth.js';
import { openSoloGame } from './helpers/games.js';

const creds = testAccountCreds();
const describeKulki = creds ? test.describe : test.describe.skip;

describeKulki('VPS — Kulki solo', () => {
  test.describe.configure({ timeout: 90_000 });

  test('start sesji i strzał (RPC)', async ({ page }) => {
    await openSoloGame(page, 'kulki_solo');
    await expect(page.getByTestId('kulki-solo-game')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('kulki-solo-score')).toContainText(/Wynik:\s*0\/50/);
    const shoot = page.getByTestId('kulki-solo-shoot');
    await expect(shoot).toBeEnabled({ timeout: 15_000 });
    await shoot.click();
    await expect(page.getByTestId('kulki-solo-score')).toContainText(/strzały:\s*1/, { timeout: 15_000 });
    await page.getByRole('button', { name: /Wróć do listy gier/i }).click();
    await expect(page.getByRole('button', { name: 'Gry solo' })).toBeVisible();
  });
});