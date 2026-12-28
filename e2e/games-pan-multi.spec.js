// @ts-check
import { test, expect } from '@playwright/test';
import {
  testAccountCreds,
  testAccount2Creds,
  testAccount3Creds,
  testAccount4Creds,
} from './helpers/auth.js';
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
  cardGameTestId,
  playFirstTrickCard,
  expectAnyPlayerOnTurn,
} from './helpers/games.js';
import fs from 'node:fs';

const creds = testAccountCreds();
const creds2 = testAccount2Creds();
const creds3 = testAccount3Creds();
const creds4 = testAccount4Creds();
const GAME_TYPE = 'pan';
const GAME = cardGameTestId(GAME_TYPE);

const describePan = creds ? test.describe : test.describe.skip;

describePan('VPS — Pan (4 graczy)', () => {
  test.describe.configure({ mode: 'serial', timeout: 300_000 });

  test('cztery konta — start i pierwszy ruch w lewie', async ({ browser }) => {
    const hasAuth =
      creds2 &&
      creds3 &&
      creds4 &&
      fs.existsSync('playwright/.auth/user2.json') &&
      fs.existsSync('playwright/.auth/user3.json') &&
      fs.existsSync('playwright/.auth/user4.json');
    test.skip(!hasAuth, 'Ustaw E2E_TEST_EMAIL_2..4 i hasła w e2e.env');

    const ctx1 = await browser.newContext({
      storageState: 'playwright/.auth/user.json',
      permissions: ['clipboard-read', 'clipboard-write'],
    });
    const ctx2 = await browser.newContext({ storageState: 'playwright/.auth/user2.json' });
    const ctx3 = await browser.newContext({ storageState: 'playwright/.auth/user3.json' });
    const ctx4 = await browser.newContext({ storageState: 'playwright/.auth/user4.json' });
    const host = await ctx1.newPage();
    const g2 = await ctx2.newPage();
    const g3 = await ctx3.newPage();
    const g4 = await ctx4.newPage();

    try {
      await leaveActiveRoom(host);
      await openCreateRoomDialog(host, 'Pan', 'pan');
      await setCreateRoomMaxPlayers(host, 4);
      await submitCreateRoom(host);

      const joinUrl = await copyJoinLink(host);
      expect(joinUrl).toMatch(/join_room=/);

      await leaveActiveRoom(g2);
      await joinCardGameInviteMaybeWaiting(g2, joinUrl, GAME_TYPE, '2/4');
      await leaveActiveRoom(g3);
      await joinCardGameInviteMaybeWaiting(g3, joinUrl, GAME_TYPE, '3/4');
      await leaveActiveRoom(g4);
      await joinCardGameFromInviteLink(g4, joinUrl, GAME);

      await expectHostCardGameStarted(host, GAME);
      await expectCardGameVisible(g2, GAME, 20_000);
      await expectCardGameVisible(g3, GAME, 20_000);

      const pages = [host, g2, g3, g4];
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
      for (const p of [host, g2, g3, g4]) {
        await leaveActiveRoom(p).catch(() => {});
      }
      await ctx1.close();
      await ctx2.close();
      await ctx3.close();
      await ctx4.close();
    }
  });
});