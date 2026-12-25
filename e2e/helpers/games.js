// @ts-check
import { expect } from '@playwright/test';

/**
 * Lobby multiplayer → wybór gry → (opcjonalnie pre-game) → dialog tworzenia.
 * @param {import('@playwright/test').Page} page
 * @param {string} [gameHeading] — np. „Kółko i Krzyżyk”
 */
export async function openCreateRoomDialog(page, gameHeading = 'Kółko i Krzyżyk') {
  await page.goto('/Games');
  await page.getByRole('button', { name: 'Zagraj z innymi' }).click();
  const card = page
    .locator('.cursor-pointer')
    .filter({ has: page.getByRole('heading', { name: gameHeading, exact: true }) })
    .first();
  await card.click({ timeout: 25_000 });
  const preGame = page.getByRole('button', { name: 'Zagraj!' });
  if (await preGame.isVisible({ timeout: 6000 }).catch(() => false)) {
    await preGame.click();
  }
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Utwórz nową grę' })).toBeVisible({
    timeout: 20_000,
  });
}

/**
 * @param {import('@playwright/test').Page} page
 */
export async function submitCreateRoom(page) {
  await page.getByRole('dialog').getByRole('button', { name: 'Utwórz' }).click();
  await expect(page.getByText('Oczekiwanie na gracza')).toBeVisible({ timeout: 30_000 });
}

/**
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<string>}
 */
export async function copyJoinLink(page) {
  await page.getByRole('button', { name: /Kopiuj link/i }).click();
  return page.evaluate(async () => navigator.clipboard.readText());
}

/**
 * @param {import('@playwright/test').Page} page
 */
export async function leaveActiveRoom(page) {
  const leave = page.getByRole('button', { name: /Opuść/i });
  if (await leave.isVisible({ timeout: 3000 }).catch(() => false)) {
    await leave.click();
    await expect(page.getByRole('heading', { name: /Strefa gier/ })).toBeVisible({ timeout: 20_000 });
  }
}

/** Plansza Kółko i Krzyżyk (9 pól) — po dołączeniu do pokoju. */
export async function expectTicTacToeBoard(page, timeoutMs = 60_000) {
  const boardCellCount = () => page.locator('.grid.grid-cols-3 button').count();
  await expect.poll(boardCellCount, { timeout: timeoutMs, intervals: [500, 1000, 2000] }).toBeGreaterThanOrEqual(9);
}

/**
 * @param {import('@playwright/test').Page} page
 * @param {string} joinUrl
 */
export async function joinGameFromInviteLink(page, joinUrl) {
  const url = new URL(joinUrl);
  await page.goto(`${url.pathname}${url.search}`);
  await expect(page.getByRole('heading', { name: 'Kółko i Krzyżyk' })).toBeVisible({ timeout: 45_000 });
  const waiting = page.getByText('Oczekiwanie na gracza');
  if (await waiting.isVisible({ timeout: 5000 }).catch(() => false)) {
    await page.goto('/Games');
    await page.getByRole('button', { name: 'Zagraj z innymi' }).click();
    const joinBtn = page.getByRole('button', { name: 'Dołącz' }).first();
    await joinBtn.click({ timeout: 30_000 });
  }
  await expectTicTacToeBoard(page);
}