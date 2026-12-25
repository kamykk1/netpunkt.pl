// @ts-check
import { expect } from '@playwright/test';

/** Plansza TTT — preferuj data-testid z komponentu gry. */
const TIC_TAC_TOE_CELL = '[data-testid^="tictactoe-cell-"]';

const JOIN_FAILURE_TOAST =
  /Brak profilu|Niewystarczające punkty|Pokój jest już pełny|Nie udało się|Nie znaleziono pokoju|zaproszenie wygasło|Nie możesz dołączyć|Zaloguj się|Wystąpił błąd|zmienił się równocześnie/i;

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

/**
 * Dołączenie do konkretnego pokoju z listy lobby (bez „pierwszego” Dołącz).
 * @param {import('@playwright/test').Page} page
 * @param {string} roomId
 */
export async function joinWaitingRoomById(page, roomId) {
  await page.goto('/Games');
  await page.getByRole('button', { name: 'Zagraj z innymi' }).click();
  const row = page.locator(`[data-e2e-room-id="${roomId}"]`);
  await expect(row).toBeVisible({ timeout: 45_000 });
  await row.getByRole('button', { name: 'Dołącz' }).click();
}

/** @param {import('@playwright/test').Page} page */
async function assertNoJoinFailureToast(page) {
  const toast = page.locator('[data-sonner-toast]').filter({ hasText: JOIN_FAILURE_TOAST });
  const n = await toast.count();
  if (n > 0) {
    const msg = (await toast.first().textContent())?.trim() || 'błąd dołączenia';
    throw new Error(`Dołączenie do gry nie powiodło się: ${msg}`);
  }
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

  let lobbyFallbackUsed = false;
  await expect.poll(
    async () => {
      await assertNoJoinFailureToast(page);

      const cells = await page.locator(TIC_TAC_TOE_CELL).count();
      if (cells >= 9) return true;

      const joinRow = page.locator(`[data-e2e-room-id="${roomId}"]`);
      if (await joinRow.isVisible().catch(() => false)) {
        if (!lobbyFallbackUsed) {
          lobbyFallbackUsed = true;
          await joinRow.getByRole('button', { name: 'Dołącz' }).click();
        }
        return false;
      }

      if (!lobbyFallbackUsed) {
        await page.getByRole('button', { name: 'Zagraj z innymi' }).click().catch(() => {});
        if (await joinRow.isVisible().catch(() => false)) {
          lobbyFallbackUsed = true;
          await joinRow.getByRole('button', { name: 'Dołącz' }).click();
        }
      }

      const resume = page.getByRole('button', { name: 'Wróć do gry' });
      if (await resume.isVisible().catch(() => false)) {
        await resume.first().click();
      }

      return (await page.locator(TIC_TAC_TOE_CELL).count()) >= 9;
    },
    { timeout: 90_000, intervals: [800, 1500, 2500] },
  ).toBeTruthy();
}