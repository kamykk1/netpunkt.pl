// @ts-check
import { test, expect } from '@playwright/test';
import { testAccountCreds } from './helpers/auth.js';
import {
  openCreateRoomDialog,
  submitCreateRoom,
  leaveActiveRoom,
  expectWaitingRoomSeated,
} from './helpers/games.js';

const creds = testAccountCreds();
const describeMahjong = creds ? test.describe : test.describe.skip;

describeMahjong('VPS — lobby Mahjong', () => {
  test.describe.configure({ timeout: 120_000 });

  test('Mahjong — pokój 1/2', async ({ page }) => {
    await leaveActiveRoom(page);
    await openCreateRoomDialog(page, 'Mahjong', 'mahjong');
    await submitCreateRoom(page);
    await expectWaitingRoomSeated(page, 'mahjong', '1/2');
    await leaveActiveRoom(page);
  });
});