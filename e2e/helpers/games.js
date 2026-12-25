// @ts-check
import { expect } from '@playwright/test';

const TIC_TAC_TOE_BOARD = '[data-testid="tictactoe-board"]';
const TIC_TAC_TOE_CELL_LEGACY = '.max-w-\\[240px\\] .grid.grid-cols-3 button';

const JOIN_FAILURE_TOAST =
  /Brak profilu|Niewystarczające punkty|Pokój jest już pełny|Nie udało się|Nie znaleziono pokoju|zaproszenie wygasło|Nie możesz dołączyć|Zaloguj się|Wystąpił błąd|zmienił się równocześnie/i;

/** @param {import('@playwright/test').Page} page */
async function tttCellCount(page) {
  const scoped = await page.locator(`${TIC_TAC_TOE_BOARD} button`).count();
  if (scoped >= 9) return scoped;
  return page.locator(TIC_TAC_TOE_CELL_LEGACY).count();
}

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
  await page.goto('/Games');
  const leave = page.getByRole('button', { name: /Opuść/i });
  if (await leave.isVisible({ timeout: 5000 }).catch(() => false)) {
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
  if ((await tttCellCount(page)) >= 9) return;

  const toast = page.locator('[data-sonner-toast]').filter({ hasText: JOIN_FAILURE_TOAST });
  const n = await toast.count();
  if (n === 0) return;

  const msg = (await toast.first().textContent())?.trim() || 'błąd dołączenia';
  throw new Error(`Dołączenie do gry nie powiodło się: ${msg}`);
}

/** Plansza Kółko i Krzyżyk po starcie meczu (status active). */
export async function expectTicTacToeBoard(page, timeoutMs = 90_000) {
  await expect.poll(() => tttCellCount(page), {
    timeout: timeoutMs,
    intervals: [500, 1000, 2000],
  }).toBeGreaterThanOrEqual(9);
}

/**
 * Host po join gościa — czeka aż zniknie ekran oczekiwania.
 * @param {import('@playwright/test').Page} page
 * @param {number} [timeoutMs]
 */
export async function expectHostMatchStarted(page, timeoutMs = 90_000) {
  await expect.poll(
    async () => {
      const waiting = await page.getByText('Oczekiwanie na gracza').isVisible().catch(() => false);
      if (!waiting && (await tttCellCount(page)) >= 9) return true;
      if (!waiting) {
        const vs = await page.getByText('VS', { exact: true }).isVisible().catch(() => false);
        if (vs) return (await tttCellCount(page)) >= 9;
      }
      return false;
    },
    { timeout: timeoutMs, intervals: [500, 1000, 2000] },
  ).toBeTruthy();
  await expectTicTacToeBoard(page, 15_000);
}

/**
 * @param {import('@playwright/test').Page} page
 */
function waitForGameJoinResponse(page) {
  return page.waitForResponse(
    (res) => {
      const url = res.url();
      if (!url.includes('/functions/v1/game-action') && !url.includes('game-action')) return false;
      if (res.request().method() !== 'POST') return false;
      const body = res.request().postData() || '';
      return /"action"\s*:\s*"join"/.test(body) && res.status() >= 200 && res.status() < 300;
    },
    { timeout: 90_000 },
  );
}

/**
 * @param {import('@playwright/test').Page} page
 * @param {string} joinUrl
 */
export async function joinGameFromInviteLink(page, joinUrl) {
  const url = new URL(joinUrl);
  const roomId = url.searchParams.get('join_room');
  expect(roomId).toBeTruthy();

  const joinResponse = waitForGameJoinResponse(page);
  await page.goto(`/Games?join_room=${roomId}`);

  const boardReady = expect
    .poll(() => tttCellCount(page), { timeout: 90_000, intervals: [400, 800, 1500] })
    .toBeGreaterThanOrEqual(9);

  try {
    await Promise.race([joinResponse, boardReady]);
  } catch {
    await assertNoJoinFailureToast(page);
    if ((await tttCellCount(page)) >= 9) return;
    throw new Error('Nie otrzymano udanego game-action join — sprawdź logi edge / profil gościa');
  }
}