// @ts-check
import { test, expect } from '@playwright/test';
import { testAccountCreds } from './helpers/auth.js';
import { openCreateRoomDialog, submitCreateRoom, leaveActiveRoom } from './helpers/games.js';

const creds = testAccountCreds();
const describeLobby = creds ? test.describe : test.describe.skip;

describeLobby('VPS — lobby gier', () => {
  test.describe.configure({ mode: 'serial', timeout: 120_000 });

  test('filtry lobby i utworzenie pokoju', async ({ page }) => {
    await page.goto('/Games');
    await page.getByRole('button', { name: 'Zagraj z innymi' }).click();

    const lobby = page.locator('[data-testid="games-lobby"]');
    await expect(lobby.getByText(/Lobby — pokoje czekające/i)).toBeVisible({ timeout: 25_000 });
    await lobby.getByRole('button', { name: 'Wszystkie gry' }).click();

    await openCreateRoomDialog(page);
    await submitCreateRoom(page);
    await expect(page.getByText('Oczekiwanie na gracza')).toBeVisible();
    const ownRow = lobby.locator('[data-e2e-room-id]').first();
    await expect(ownRow).toBeVisible({ timeout: 20_000 });
    await expect(ownRow).toHaveAttribute('data-e2e-seated', '1/2');
    await leaveActiveRoom(page);
  });

  test('szybkie dołączenie — brak pokoju pokazuje komunikat', async ({ page }) => {
    await page.goto('/Games');
    await page.getByRole('button', { name: 'Zagraj z innymi' }).click();
    const tttCard = page
      .locator('.cursor-pointer')
      .filter({ has: page.getByRole('heading', { name: 'Kółko i Krzyżyk', exact: true }) })
      .first();
    await tttCard.getByRole('button', { name: 'Dołącz', exact: true }).click();
    await expect(page.getByText(/Brak wolnego pokoju/i)).toBeVisible({ timeout: 15_000 });
  });
});