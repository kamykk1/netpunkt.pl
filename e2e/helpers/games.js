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