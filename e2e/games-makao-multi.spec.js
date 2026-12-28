// @ts-check
import { test, expect } from '@playwright/test';
import { testAccountCreds, testAccount2Creds } from './helpers/auth.js';
import {
  openCreateRoomDialog,
  setCreateRoomMaxPlayers,
  submitCreateRoom,
  copyJoinLink,
  leaveActiveRoom,
  joinCardGameFromInviteLink,
  expectHostCardGameStarted,
  makaoDrawCard,
  expectCardGameOnTurn,
} from './helpers/games.js';
import fs from 'node:fs';

const creds = testAccountCreds();
const creds2 = testAccount2Creds();
const describeMakaoMp = creds ? test.describe : test.describe.skip;

describeMakaoMp('VPS — Makao 2-os. (pokój na 2 graczy)', () => {
  test.describe.configure({ mode: 'serial', timeout: 180_000 });

  test('dwa konta — start i wymiana tur (dobieranie)', async ({ browser }) => {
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
      await leaveActiveRoom(host);
      await openCreateRoomDialog(host, 'Makao', 'makao');
      await setCreateRoomMaxPlayers(host, 2);
      await submitCreateRoom(host);

      const joinUrl = await copyJoinLink(host);
      expect(joinUrl).toMatch(/join_room=/);

      await leaveActiveRoom(guest);
      await joinCardGameFromInviteLink(guest, joinUrl, 'makao-game');
      await expectHostCardGameStarted(host, 'makao-game');

      await makaoDrawCard(host);
      await expectCardGameOnTurn(guest, 'makao-game', 45_000);
      await makaoDrawCard(guest);
      await expectCardGameOnTurn(host, 'makao-game', 45_000);
    } finally {
      await leaveActiveRoom(host).catch(() => {});
      await leaveActiveRoom(guest).catch(() => {});
      await context1.close();
      await context2.close();
    }
  });
});