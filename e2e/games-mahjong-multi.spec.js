// @ts-check
import { test, expect } from '@playwright/test';
import { testAccountCreds, testAccount2Creds, ensureCookieConsentForTests } from './helpers/auth.js';
import {
  openCreateRoomDialog,
  submitCreateRoom,
  copyJoinLink,
  leaveActiveRoom,
  joinMahjongFromInviteLink,
  expectHostMahjongStarted,
  mahjongDrawAndDiscard,
  expectMahjongGameOnTurn,
  enableMahjongE2eRig,
  mahjongRigAndWin,
} from './helpers/games.js';
import fs from 'node:fs';

const creds = testAccountCreds();
const creds2 = testAccount2Creds();
const describeMahjongMp = creds ? test.describe : test.describe.skip;

describeMahjongMp('VPS — Mahjong 2-os.', () => {
  test.describe.configure({ mode: 'serial', timeout: 180_000 });

  test('dwa konta — start meczu przez link', async ({ browser }) => {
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
    await ensureCookieConsentForTests(host);
    await ensureCookieConsentForTests(guest);

    try {
      await leaveActiveRoom(host);
      await openCreateRoomDialog(host, 'Mahjong', 'mahjong');
      await submitCreateRoom(host);

      const joinUrl = await copyJoinLink(host);
      expect(joinUrl).toMatch(/join_room=/);

      await leaveActiveRoom(guest);
      await joinMahjongFromInviteLink(guest, joinUrl);
      await expectHostMahjongStarted(host);

      await expect(host.locator('[data-testid="mahjong-game"]')).toBeVisible();
      await expect(guest.locator('[data-testid="mahjong-game"]')).toBeVisible();

      await mahjongDrawAndDiscard(host);
      await expectMahjongGameOnTurn(guest, 45_000);
      await mahjongDrawAndDiscard(guest);
      await expectMahjongGameOnTurn(host, 45_000);
    } finally {
      await leaveActiveRoom(host).catch(() => {});
      await leaveActiveRoom(guest).catch(() => {});
      await context1.close();
      await context2.close();
    }
  });

  test('dwa konta — wygrana przez Mam! (E2E rig)', async ({ browser }) => {
    test.skip(
      process.env.MAHJONG_E2E_RIG !== '1',
      'Opcjonalnie: MAHJONG_E2E_RIG=1 w e2e.env + ALLOW_MAHJONG_E2E_RIG=1 na edge',
    );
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
    await ensureCookieConsentForTests(host);
    await ensureCookieConsentForTests(guest);

    try {
      await enableMahjongE2eRig(host);
      await enableMahjongE2eRig(guest);
      await leaveActiveRoom(host);
      await openCreateRoomDialog(host, 'Mahjong', 'mahjong');
      await submitCreateRoom(host);

      const joinUrl = await copyJoinLink(host);
      await leaveActiveRoom(guest);
      await joinMahjongFromInviteLink(guest, joinUrl);
      await expectHostMahjongStarted(host);

      await mahjongRigAndWin(host);
      await expect(guest.getByText('Przegrałeś', { exact: true })).toBeVisible({ timeout: 45_000 });
    } finally {
      await leaveActiveRoom(host).catch(() => {});
      await leaveActiveRoom(guest).catch(() => {});
      await context1.close();
      await context2.close();
    }
  });
});