// @ts-check
import { test, expect } from '@playwright/test';
import { testAccountCreds, testAccount2Creds } from './helpers/auth.js';
import {
  openCreateRoomDialog,
  submitCreateRoom,
  copyJoinLink,
  leaveActiveRoom,
} from './helpers/games.js';
import fs from 'node:fs';

const creds = testAccountCreds();
const creds2 = testAccount2Creds();
const describeMp = creds ? test.describe : test.describe.skip;

describeMp('VPS — multiplayer', () => {
  test.describe.configure({ mode: 'serial', timeout: 120_000 });

  test('tworzenie pokoju — ekran oczekiwania', async ({ page }) => {
    await openCreateRoomDialog(page);
    await submitCreateRoom(page);
    await expect(page.getByRole('button', { name: /Kopiuj link/i })).toBeVisible();
    await leaveActiveRoom(page);
  });

  test('dwa konta — dołączenie przez link (Kółko i Krzyżyk)', async ({ browser }) => {
    test.skip(
      !creds2 || !fs.existsSync('playwright/.auth/user2.json'),
      'Ustaw E2E_TEST_EMAIL_2 / E2E_TEST_PASSWORD_2 w e2e.env',
    );

    const context1 = await browser.newContext({
      storageState: 'playwright/.auth/user.json',
      permissions: ['clipboard-read', 'clipboard-write'],
    });
    const context2 = await browser.newContext({ storageState: 'playwright/.auth/user2.json' });
    const host = await context1.newPage();
    const guest = await context2.newPage();

    try {
      await openCreateRoomDialog(host);
      await submitCreateRoom(host);

      const joinUrl = await copyJoinLink(host);
      expect(joinUrl).toMatch(/join_room=/);

      await guest.goto(joinUrl);
      await expect(guest.getByRole('heading', { name: 'Kółko i Krzyżyk' })).toBeVisible({ timeout: 45_000 });
      await expect(guest.locator('.grid.grid-cols-3').first()).toBeVisible({ timeout: 30_000 });
      await expect(host.locator('.grid.grid-cols-3').first()).toBeVisible({ timeout: 30_000 });
    } finally {
      await leaveActiveRoom(host).catch(() => {});
      await leaveActiveRoom(guest).catch(() => {});
      await context1.close();
      await context2.close();
    }
  });
});