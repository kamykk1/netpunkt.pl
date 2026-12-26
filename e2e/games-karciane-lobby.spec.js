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
const describeKarciane = creds ? test.describe : test.describe.skip;

describeKarciane('VPS — lobby gier karcianych (max graczy)', () => {
  test.describe.configure({ mode: 'serial', timeout: 120_000 });

  test('Makao — pokój 1/4', async ({ page }) => {
    await page.goto('/Games');
    await page.getByRole('button', { name: 'Zagraj z innymi' }).click();
    await openCreateRoomDialog(page, 'Makao');
    await submitCreateRoom(page);
    await expect(page.getByText('Oczekiwanie na gracza')).toBeVisible();
    await expectOwnLobbyRow(page, 'makao', '1/4');
    await leaveActiveRoom(page);
  });

  test('3-5-8 — pokój 1/3', async ({ page }) => {
    await page.goto('/Games');
    await page.getByRole('button', { name: 'Zagraj z innymi' }).click();
    await openCreateRoomDialog(page, '3-5-8');
    await submitCreateRoom(page);
    await expect(page.getByText('Oczekiwanie na gracza')).toBeVisible();
    await expectOwnLobbyRow(page, 'game358', '1/3');
    await leaveActiveRoom(page);
  });

  test('Pan — pokój 1/4', async ({ page }) => {
    await page.goto('/Games');
    await page.getByRole('button', { name: 'Zagraj z innymi' }).click();
    await openCreateRoomDialog(page, 'Pan');
    await submitCreateRoom(page);
    await expect(page.getByText('Oczekiwanie na gracza')).toBeVisible();
    await expectOwnLobbyRow(page, 'pan', '1/4');
    await leaveActiveRoom(page);
  });
});