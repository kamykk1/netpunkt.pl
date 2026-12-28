// @ts-check
import { test } from '@playwright/test';
import { testAccountCreds } from './helpers/auth.js';
import {
  openCreateRoomDialog,
  submitCreateRoom,
  leaveActiveRoom,
  expectWaitingRoomSeated,
} from './helpers/games.js';

const creds = testAccountCreds();
const describeKarciane = creds ? test.describe : test.describe.skip;

describeKarciane('VPS — lobby gier karcianych (max graczy)', () => {
  test.describe.configure({ mode: 'serial', timeout: 120_000 });

  test('Makao — pokój 1/4', async ({ page }) => {
    await leaveActiveRoom(page);
    await openCreateRoomDialog(page, 'Makao', 'makao');
    await submitCreateRoom(page);
    await expectWaitingRoomSeated(page, 'makao', '1/4');
    await leaveActiveRoom(page);
  });

  test('3-5-8 — pokój 1/3', async ({ page }) => {
    await leaveActiveRoom(page);
    await openCreateRoomDialog(page, '3-5-8', 'game358');
    await submitCreateRoom(page);
    await expectWaitingRoomSeated(page, 'game358', '1/3');
    await leaveActiveRoom(page);
  });

  test('Pan — pokój 1/4', async ({ page }) => {
    await leaveActiveRoom(page);
    await openCreateRoomDialog(page, 'Pan', 'pan');
    await submitCreateRoom(page);
    await expectWaitingRoomSeated(page, 'pan', '1/4');
    await leaveActiveRoom(page);
  });

  test('Kierki — pokój 1/4', async ({ page }) => {
    await leaveActiveRoom(page);
    await openCreateRoomDialog(page, 'Kierki', 'kierki');
    await submitCreateRoom(page);
    await expectWaitingRoomSeated(page, 'kierki', '1/4');
    await leaveActiveRoom(page);
  });

  test('Brydż — pokój 1/4', async ({ page }) => {
    await leaveActiveRoom(page);
    await openCreateRoomDialog(page, 'Brydż', 'bridge');
    await submitCreateRoom(page);
    await expectWaitingRoomSeated(page, 'bridge', '1/4');
    await leaveActiveRoom(page);
  });
});