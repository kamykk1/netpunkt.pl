// @ts-check
import { test, expect } from '@playwright/test';
import { testAccountCreds, testAccount2Creds, testAccount3Creds } from './helpers/auth.js';
import {
  openCreateRoomDialog,
  setCreateRoomMaxPlayers,
  submitCreateRoom,
  copyJoinLink,
  leaveActiveRoom,
  joinCardGameInviteMaybeWaiting,
  joinCardGameFromInviteLink,
  expectHostCardGameStarted,
  expectCardGameVisible,
  playFirstTrickCard,
  expectAnyPlayerOnTurn,
} from './helpers/games.js';
import fs from 'node:fs';

const creds = testAccountCreds();
const creds2 = testAccount2Creds();
const creds3 = testAccount3Creds();
const GAME = 'game358-game';

const describe358 = creds ? test.describe : test.describe.skip;

describe358('VPS — 3-5-8 (3 graczy)', () => {
  test.describe.configure({ mode: 'serial', timeout: 240_000 });

  test('trzy konta — start i pierwszy ruch w lewie', async ({ browser }) => {
    test.skip(
      !creds2 || !creds3 || !fs.existsSync('playwright/.auth/user2.json') || !fs.existsSync('playwright/.auth/user3.json'),
      'Ustaw E2E_TEST_EMAIL_2/3 i hasła w e2e.env',
    );

    const ctx1 = await browser.newContext({
      storageState: 'playwright/.auth/user.json',
      permissions: ['clipboard-read', 'clipboard-write'],
    });
    const ctx2 = await browser.newContext({ storageState: 'playwright/.auth/user2.json' });
    const ctx3 = await browser.newContext({ storageState: 'playwright/.auth/user3.json' });
    const host = await ctx1.newPage();
    const guest2 = await ctx2.newPage();
    const guest3 = await ctx3.newPage();

    try {
      await leaveActiveRoom(host);
      await openCreateRoomDialog(host, '3-5-8', 'game358');
      await setCreateRoomMaxPlayers(host, 3);
      await submitCreateRoom(host);

      const joinUrl = await copyJoinLink(host);
      expect(joinUrl).toMatch(/join_room=/);

      await leaveActiveRoom(guest2);
      await joinCardGameInviteMaybeWaiting(guest2, joinUrl, 'game358', '2/3');

      await leaveActiveRoom(guest3);
      await joinCardGameFromInviteLink(guest3, joinUrl, GAME);
      await expectHostCardGameStarted(host, GAME);

      await expectCardGameVisible(guest2, GAME, 20_000);
      const pages = [host, guest2, guest3];
      await expectAnyPlayerOnTurn(pages, GAME, 30_000);

      /** @type {import('@playwright/test').Page | null} */
      let actor = null;
      for (const p of pages) {
        const onTurn = await p
          .locator(`[data-testid="${GAME}"]`)
          .getByText('Twoja kolej', { exact: true })
          .isVisible()
          .catch(() => false);
        if (onTurn) {
          actor = p;
          await playFirstTrickCard(p, GAME);
          break;
        }
      }
      expect(actor).not.toBeNull();

      await expectAnyPlayerOnTurn(
        pages.filter((p) => p !== actor),
        GAME,
        45_000,
      );
    } finally {
      await leaveActiveRoom(host).catch(() => {});
      await leaveActiveRoom(guest2).catch(() => {});
      await leaveActiveRoom(guest3).catch(() => {});
      await ctx1.close();
      await ctx2.close();
      await ctx3.close();
    }
  });
});