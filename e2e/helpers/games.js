// @ts-check
import { expect } from '@playwright/test';

/** Selektor planszy Kółko i Krzyżyk (9 pól) — nie mylić z kartą gry w lobby (h3). */
const TIC_TAC_TOE_CELL = '.max-w-\\[240px\\] .grid.grid-cols-3 button';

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

/** @param {import('@playwright/test').Page} page */
async function joinFirstOpenRoomFromLobby(page) {
  await page.goto('/Games');
  await page.getByRole('button', { name: 'Zagraj z innymi' }).click();
  const joinBtn = page.getByRole('button', { name: 'Dołącz' }).first();
  await joinBtn.click({ timeout: 30_000 });
}

/** Plansza Kółko i Krzyżyk po starcie meczu (status active). */
export async function expectTicTacToeBoard(page, timeoutMs = 90_000) {
  await expect.poll(() => page.locator(TIC_TAC_TOE_CELL).count(), {
    timeout: timeoutMs,
    intervals: [500, 1000, 2000],
  }).toBeGreaterThanOrEqual(9);
}

/**
 * @param {import('@playwright/test').Page} page
 * @param {string} joinUrl
 */
export async function joinGameFromInviteLink(page, joinUrl) {
  const url = new URL(joinUrl);
  const roomId = url.searchParams.get('join_room');
  expect(roomId).toBeTruthy();
  await page.goto(`/Games?join_room=${roomId}`);

  await expect.poll(async () => {
    const cells = await page.locator(TIC_TAC_TOE_CELL).count();
    if (cells >= 9) return true;

    const waitingInRoom = await page
      .getByRole('heading', { level: 1, name: 'Kółko i Krzyżyk' })
      .isVisible()
      .then(async (h1) => h1 && (await page.getByText('Oczekiwanie na gracza').isVisible().catch(() => false)))
      .catch(() => false);

    const lobbyOnly = await page
      .getByRole('heading', { level: 3, name: 'Kółko i Krzyżyk' })
      .isVisible()
      .catch(() => false);

    if (waitingInRoom || lobbyOnly || cells === 0) {
      await joinFirstOpenRoomFromLobby(page).catch(() => {});
    }
    return (await page.locator(TIC_TAC_TOE_CELL).count()) >= 9;
  }, { timeout: 90_000 }).toBeTruthy();
}