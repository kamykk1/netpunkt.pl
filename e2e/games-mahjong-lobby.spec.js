// @ts-check
import { test, expect } from '@playwright/test';
import { testAccountCreds } from './helpers/auth.js';
import {
  openCreateRoomDialog,
  submitCreateRoom,
  leaveActiveRoom,
  expectOwnLobbyRow,
} from './helpers/games.js';

const creds = testAccountCreds();
const describeMahjong = creds ? test.describe : test.describe.skip;

describeMahjong('VPS — lobby Mahjong', () => {
  test('Mahjong — pokój 1/4 (katalog maxPlayers)', async ({ page }) => {
    await page.goto('/Games');
    await page.getByRole('button', { name: 'Zagraj z innymi' }).click();
    await openCreateRoomDialog(page, 'Mahjong');
    await submitCreateRoom(page);
    await expect(page.getByText('Oczekiwanie na gracza')).toBeVisible({ timeout: 30_000 });
    await expectOwnLobbyRow(page, 'mahjong', '1/4');
    await leaveActiveRoom(page);
  });
});