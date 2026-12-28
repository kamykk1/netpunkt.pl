// @ts-check
import { test, expect } from '@playwright/test';
import { testAccountCreds } from './helpers/auth.js';
import {
  gotoApp,
  openCreateRoomDialog,
  submitCreateRoom,
  leaveActiveRoom,
  expectWaitingRoomSeated,
} from './helpers/games.js';

const creds = testAccountCreds();
const describeLobby = creds ? test.describe : test.describe.skip;

describeLobby('VPS — lobby gier', () => {
  test.describe.configure({ mode: 'serial', timeout: 120_000 });

  test('filtry lobby i utworzenie pokoju', async ({ page }) => {
    await gotoApp(page, '/Games');
    await page.getByRole('button', { name: 'Zagraj z innymi' }).click();

    const lobby = page.locator('[data-testid="games-lobby"]');
    await expect(lobby.getByText(/Lobby — pokoje czekające/i)).toBeVisible({ timeout: 25_000 });
    await lobby.getByRole('button', { name: 'Wszystkie gry' }).click();
    await expect(lobby.locator('[data-e2e-lobby-quick-join]')).toBeVisible();

    await leaveActiveRoom(page);
    await openCreateRoomDialog(page, 'Kółko i Krzyżyk', 'tictactoe');
    await submitCreateRoom(page);
    await expectWaitingRoomSeated(page, 'tictactoe', '1/2');
    await leaveActiveRoom(page);
  });

  test('szybkie dołączenie — brak pokoju pokazuje komunikat', async ({ page }) => {
    await gotoApp(page, '/Games');
    await page.getByRole('button', { name: 'Zagraj z innymi' }).click();
    const lobby = page.locator('[data-testid="games-lobby"]');
    await expect(lobby.getByText(/Lobby — pokoje czekające/i)).toBeVisible({ timeout: 25_000 });
    const tttCard = page.locator('[data-e2e-multi-game="tictactoe"]').first();
    const cardJoin = tttCard.getByRole('button', { name: 'Dołącz', exact: true });
    await expect(cardJoin).toBeVisible({ timeout: 15_000 });
    await cardJoin.click();
    await expect(page.getByText(/Brak wolnego pokoju/i)).toBeVisible({ timeout: 15_000 });
  });
});