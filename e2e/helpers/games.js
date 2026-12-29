// @ts-check
import { expect } from '@playwright/test';
import { dismissCookieBannerIfVisible, ensureCookieConsentForTests } from './auth.js';

const CREATE_FAIL_TOAST =
  /Niewystarczające|Nie udało|Wystąpił błąd|Brak profilu|zablokow|odbierz|nie można/i;

/** @param {import('@playwright/test').Page} page */
function createRoomDialog(page) {
  return page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'Utwórz nową grę' }) });
}

/** Cookie banner + nawigacja (baner zasłania przyciski na /login i /Games). */
export async function gotoApp(page, path) {
  await ensureCookieConsentForTests(page);
  await page.goto(path);
  await dismissCookieBannerIfVisible(page);
}

const TIC_TAC_TOE_BOARD = '[data-testid="tictactoe-board"]';
const TIC_TAC_TOE_CELL_LEGACY = '.max-w-\\[240px\\] .grid.grid-cols-3 button';

const JOIN_FAILURE_TOAST =
  /Brak profilu|Niewystarczające punkty|Pokój jest już pełny|Nie udało się|Nie znaleziono pokoju|zaproszenie wygasło|Nie możesz dołączyć|Zaloguj się|Wystąpił błąd|zmienił się równocześnie/i;

/**
 * Zakładka Gry solo → karta → (pre-game) → widok gry.
 * @param {import('@playwright/test').Page} page
 * @param {string} gameKey — np. kulki_solo, pasjans
 */
export async function openSoloGame(page, gameKey) {
  await gotoApp(page, '/Games');
  await page.getByRole('button', { name: 'Gry solo' }).click();
  const card = page.locator(`[data-e2e-solo-game="${gameKey}"]`);
  await expect(card).toBeVisible({ timeout: 25_000 });
  await card.click();
  await dismissPreGameIfVisible(page);
}

/** Bramka reklamy przed grą (nowy Admitad / stary baner). */
export async function dismissPreGameIfVisible(page) {
  const kontynuuj = page.getByRole('button', { name: 'Kontynuuj grę' });
  const bannerVisible =
    (await kontynuuj.isVisible({ timeout: 4000 }).catch(() => false)) ||
    (await page.getByRole('button', { name: /Poczekaj na koniec reklamy/i }).isVisible({ timeout: 1000 }).catch(() => false));

  if (bannerVisible) {
    await expect(kontynuuj).toBeEnabled({ timeout: 35_000 });
    await kontynuuj.click();
    return;
  }

  const legacy = page.getByRole('button', { name: 'Zagraj!' });
  if (await legacy.isVisible({ timeout: 2000 }).catch(() => false)) {
    await legacy.click();
  }
}

/** @param {import('@playwright/test').Page} page */
async function tttCellCount(page) {
  const scoped = await page.locator(`${TIC_TAC_TOE_BOARD} button`).count();
  if (scoped >= 9) return scoped;
  return page.locator(TIC_TAC_TOE_CELL_LEGACY).count();
}

/**
 * Lobby multiplayer → wybór gry → (opcjonalnie pre-game) → dialog tworzenia.
 * @param {import('@playwright/test').Page} page
 * @param {string} [gameHeading]
 * @param {string} [gameKey] — stabilniejsze niż tytuł (np. mahjong)
 */
export async function openCreateRoomDialog(page, gameHeading = 'Kółko i Krzyżyk', gameKey = null) {
  await gotoApp(page, '/Games');
  await page.getByRole('button', { name: 'Zagraj z innymi' }).click();
  const card = gameKey
    ? page.locator(`[data-e2e-multi-game="${gameKey}"]`).first()
    : page
        .locator('.cursor-pointer')
        .filter({ has: page.getByRole('heading', { name: gameHeading, exact: true }) })
        .first();
  await expect(card).toBeVisible({ timeout: 25_000 });
  await card.scrollIntoViewIfNeeded();
  await card.click({ timeout: 25_000 });
  await dismissPreGameIfVisible(page);
  await expect(createRoomDialog(page)).toBeVisible({ timeout: 25_000 });
}

/**
 * Liczba graczy w dialogu tworzenia (gry >2 os. — np. Makao 2/3/4).
 * @param {import('@playwright/test').Page} page
 * @param {number} n
 */
export async function setCreateRoomMaxPlayers(page, n) {
  const dlg = createRoomDialog(page);
  const btn = dlg.getByRole('button', { name: `${n} graczy`, exact: true });
  await expect(btn).toBeVisible({ timeout: 10_000 });
  await btn.click();
}

/**
 * @param {import('@playwright/test').Page} page
 */
export async function submitCreateRoom(page) {
  await dismissCookieBannerIfVisible(page);
  const dlg = createRoomDialog(page);
  await dlg.getByRole('button', { name: 'Utwórz' }).click();
  const waiting = page.getByTestId('game-waiting-room');
  const toasts = page.locator('[data-sonner-toast]');
  try {
    await expect
      .poll(
        async () => {
          const n = await toasts.count();
          for (let i = 0; i < n; i++) {
            const text = (await toasts.nth(i).textContent())?.trim() || '';
            if (!text) continue;
            if (/Pokój utworzony|skopiowano|Link skopiowany/i.test(text)) continue;
            if (
              CREATE_FAIL_TOAST.test(text) ||
              /Profile not found|Unknown game type|Not authenticated|game_rooms_prepare_insert/i.test(text)
            ) {
              throw new Error(`Utworzenie pokoju nie powiodło się: ${text}`);
            }
          }
          if (await waiting.isVisible().catch(() => false)) return true;
          return false;
        },
        { timeout: 90_000, intervals: [300, 500, 1000, 2000] },
      )
      .toBeTruthy();
  } catch (err) {
    const createdToast = page.locator('[data-sonner-toast]').filter({ hasText: /Pokój utworzony/i });
    const hasToast = await createdToast.first().isVisible().catch(() => false);
    const hasWaiting = await waiting.isVisible().catch(() => false);
    if (hasToast && !hasWaiting) {
      throw new Error(
        'Pokój utworzony (toast), ale brak ekranu oczekiwania data-testid=game-waiting-room — sprawdź deploy frontu (update-vps) lub stan UI na zrzucie ekranu.',
      );
    }
    throw err;
  }
  await expect(page.getByRole('button', { name: /Kopiuj link/i })).toBeVisible({ timeout: 15_000 });
}

/**
 * Ekran oczekiwania hosta (lista lobby jest ukryta, gdy activeRoom jest ustawiony).
 * @param {import('@playwright/test').Page} page
 * @param {string} gameType
 * @param {string} seated
 */
export async function expectWaitingRoomSeated(page, gameType, seated) {
  const box = page.getByTestId('game-waiting-room');
  await expect(box).toHaveAttribute('data-e2e-game-type', gameType, { timeout: 15_000 });
  await expect
    .poll(async () => box.getAttribute('data-e2e-seated'), {
      timeout: 60_000,
      intervals: [300, 500, 1000, 2000],
    })
    .toBe(seated);
}

/**
 * Wiersz lobby dla typu gry hosta (własny pokój).
 * @param {import('@playwright/test').Page} page
 * @param {string} gameType — np. makao, game358
 * @param {string} seated — np. "1/4"
 */
export async function expectOwnLobbyRow(page, gameType, seated) {
  const lobby = page.locator('[data-testid="games-lobby"]');
  const row = lobby.locator(`[data-e2e-game-type="${gameType}"]`).first();
  await expect(row).toBeVisible({ timeout: 25_000 });
  await expect(row).toHaveAttribute('data-e2e-seated', seated);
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
  await gotoApp(page, '/Games');

  const leaveNow = page.getByRole('button', { name: /Opuść/i });
  if (await leaveNow.isVisible({ timeout: 4000 }).catch(() => false)) {
    await leaveNow.click();
    await expect(page.getByRole('heading', { name: /Strefa gier/ })).toBeVisible({ timeout: 20_000 });
    return;
  }

  await page.getByRole('button', { name: 'Zagraj z innymi' }).click({ timeout: 15_000 }).catch(() => {});

  const resume = page.getByRole('button', { name: /Wróć do gry/i });
  if (await resume.first().isVisible({ timeout: 4000 }).catch(() => false)) {
    await resume.first().click();
  }

  const leave = page.getByRole('button', { name: /Opuść/i });
  if (await leave.isVisible({ timeout: 8000 }).catch(() => false)) {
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
  await gotoApp(page, '/Games');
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
      const waiting = await page.getByTestId('game-waiting-room').isVisible().catch(() => false);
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
 * @param {string} joinUrl
 */
const MAHJONG_GAME = '[data-testid="mahjong-game"]';

/** Widok Mahjong po starcie meczu (status active) — bez wymogu przycisków tury (widzi je tylko gracz na ruchu). */
export async function expectMahjongGameVisible(page, timeoutMs = 90_000) {
  await expect(page.locator(MAHJONG_GAME)).toBeVisible({ timeout: timeoutMs });
}

/** Mahjong + kontrolki tury (Dobierz / Mam!) — tylko gdy testowany gracz ma ruch. */
export async function expectMahjongGameOnTurn(page, timeoutMs = 90_000) {
  await expectMahjongGameVisible(page, timeoutMs);
  const root = page.locator(MAHJONG_GAME);
  await expect(root.getByRole('button', { name: 'Dobierz' })).toBeVisible({ timeout: 15_000 });
}

const MAHJONG_HAND = '[data-testid="mahjong-hand"]';

/** Kafelki w ręce (bez przycisków Dobierz / Mam!). */
function mahjongHandTiles(page) {
  return page.locator(`${MAHJONG_GAME} ${MAHJONG_HAND} button`);
}

/** Baner RODO / zamknięte dialogi zasłaniają Dobierz na VPS. */
async function mahjongClearUiBlockers(page) {
  await dismissCookieBannerIfVisible(page);
  await page.keyboard.press('Escape');
}

/** Klik w grze — przy pełnoekranowym overlay (html intercepts) użyj force. */
async function mahjongGameClick(locator) {
  await locator.scrollIntoViewIfNeeded();
  try {
    await locator.click({ timeout: 12_000 });
  } catch (err) {
    const msg = String(err?.message ?? err);
    if (msg.includes('intercepts pointer events') || msg.includes('Timeout')) {
      await locator.click({ force: true });
      return;
    }
    throw err;
  }
}

/** Dobierz jedną płytkę — wymaga ruchu testowanego gracza. */
export async function mahjongDrawOnce(page) {
  await expectMahjongGameOnTurn(page, 30_000);
  await mahjongClearUiBlockers(page);
  const tiles = mahjongHandTiles(page);
  const before = await tiles.count();
  const draw = page.locator(MAHJONG_GAME).getByRole('button', { name: 'Dobierz' });
  await mahjongGameClick(draw);
  await expect
    .poll(async () => tiles.count(), { timeout: 25_000, intervals: [400, 800, 1500] })
    .toBe(before + 1);
}

/** Odrzuć pierwszą aktywną płytkę z ręki (po dobraniu). */
export async function mahjongDiscardOnce(page) {
  await expectMahjongGameOnTurn(page, 20_000);
  await mahjongClearUiBlockers(page);
  const tiles = mahjongHandTiles(page);
  const before = await tiles.count();
  const playable = page.locator(`${MAHJONG_GAME} ${MAHJONG_HAND} button:not([disabled])`).first();
  await expect(playable).toBeEnabled({ timeout: 10_000 });
  await mahjongGameClick(playable);
  await expect
    .poll(async () => tiles.count(), { timeout: 25_000, intervals: [400, 800, 1500] })
    .toBe(before - 1);
}

/** Dobierz + odrzuć — pełna tura gracza na ruchu. */
export async function mahjongDrawAndDiscard(page) {
  await mahjongDrawOnce(page);
  await mahjongDiscardOnce(page);
}

/** Włącza przycisk rig na froncie (edge musi mieć ALLOW_MAHJONG_E2E_RIG=1). Wywołaj przed pierwszą nawigacją na domenę aplikacji. */
export async function enableMahjongE2eRig(page) {
  await page.addInitScript(() => {
    try {
      localStorage.setItem('np_e2e_mahjong_rig', '1');
    } catch {
      /* about:blank / cross-origin — ignoruj */
    }
  });
}

/** Ustaw wygrywającą rękę (rig) i zakończ przyciskiem Mam! */
export async function mahjongRigAndWin(page) {
  await expectMahjongGameOnTurn(page, 30_000);
  await mahjongClearUiBlockers(page);
  const root = page.locator(MAHJONG_GAME);
  await mahjongGameClick(root.getByTestId('mahjong-e2e-rig'));
  await mahjongGameClick(root.getByRole('button', { name: 'Mam!' }));
  await expect(page.getByText('Wygrałeś!', { exact: true })).toBeVisible({ timeout: 45_000 });
}

/** @deprecated użyj mahjongDrawAndDiscard */
export const mahjongHostDrawAndDiscard = mahjongDrawAndDiscard;

/** Host Mahjong — drugi gracz dołączył, gra wystartowała. */
export async function expectHostMahjongStarted(page, timeoutMs = 90_000) {
  await expect.poll(
    async () => {
      const waiting = await page.getByText('Oczekiwanie na gracza').isVisible().catch(() => false);
      if (waiting) return false;
      return page.locator(MAHJONG_GAME).isVisible().catch(() => false);
    },
    { timeout: timeoutMs, intervals: [500, 1000, 2000] },
  ).toBeTruthy();
  await expectMahjongGameOnTurn(page, 20_000);
}

/**
 * Gość — link zaproszenia do Mahjong (2-os.).
 * @param {import('@playwright/test').Page} page
 * @param {string} joinUrl
 */
export async function joinMahjongFromInviteLink(page, joinUrl) {
  const url = new URL(joinUrl);
  const roomId = url.searchParams.get('join_room');
  expect(roomId).toBeTruthy();
  await gotoApp(page, `/Games?join_room=${roomId}`);
  try {
    await expectMahjongGameVisible(page, 90_000);
  } catch {
    await assertNoJoinFailureToast(page);
    const waiting = await page.getByText('Oczekiwanie na gracza').isVisible().catch(() => false);
    const inGame = await page.locator(MAHJONG_GAME).isVisible().catch(() => false);
    throw new Error(
      `Gość nie wszedł do Mahjong (room=${roomId}, waiting=${waiting}, mahjong-ui=${inGame})`,
    );
  }
}

export async function joinGameFromInviteLink(page, joinUrl) {
  const url = new URL(joinUrl);
  const roomId = url.searchParams.get('join_room');
  expect(roomId).toBeTruthy();

  await gotoApp(page, `/Games?join_room=${roomId}`);

  try {
    await expectTicTacToeBoard(page, 90_000);
  } catch {
    await assertNoJoinFailureToast(page);
    const waiting = await page.getByText('Oczekiwanie na gracza').isVisible().catch(() => false);
    const lobby = await page.getByRole('heading', { name: /Strefa gier/ }).isVisible().catch(() => false);
    throw new Error(
      `Gość nie wszedł do meczu (plansza 0 komórek). waiting=${waiting} lobby=${lobby} room=${roomId}`,
    );
  }
}

/** @param {string} gameType — np. pan, makao, game358 */
export function cardGameTestId(gameType) {
  if (gameType === 'game358') return 'game358-game';
  return `${gameType}-game`;
}

/**
 * @param {string} gameTestId — data-testid komponentu gry
 */
function cardGameRoot(page, gameTestId) {
  return page.locator(`[data-testid="${gameTestId}"]`);
}

/** Widok gry karcianej po starcie — bez wymogu tury. */
export async function expectCardGameVisible(page, gameTestId, timeoutMs = 90_000) {
  await expect(cardGameRoot(page, gameTestId)).toBeVisible({ timeout: timeoutMs });
}

/** Gra karciana + odznaka „Twoja kolej” — gracz na ruchu. */
export async function expectCardGameOnTurn(page, gameTestId, timeoutMs = 90_000) {
  await expectCardGameVisible(page, gameTestId, timeoutMs);
  await expect(cardGameRoot(page, gameTestId).getByText('Twoja kolej', { exact: true })).toBeVisible({
    timeout: 20_000,
  });
}

/** Host — goście dołączyli, gra wystartowała (bez wymogu tury hosta — 358/Pan: pierwszy ruch może mieć inny gracz). */
export async function expectHostCardGameStarted(page, gameTestId, timeoutMs = 90_000) {
  await expect
    .poll(
      async () => {
        const waiting = await page.getByTestId('game-waiting-room').isVisible().catch(() => false);
        if (waiting) return false;
        return cardGameRoot(page, gameTestId).isVisible().catch(() => false);
      },
      { timeout: timeoutMs, intervals: [500, 1000, 2000] },
    )
    .toBeTruthy();
  await expectCardGameVisible(page, gameTestId, 20_000);
}

/**
 * @param {import('@playwright/test').Page} page
 * @param {string} joinUrl
 * @param {string} gameTestId
 */
async function openJoinRoomLink(page, joinUrl) {
  const url = new URL(joinUrl);
  const roomId = url.searchParams.get('join_room');
  expect(roomId).toBeTruthy();
  await gotoApp(page, `/Games?join_room=${roomId}`);
  await expect
    .poll(
      async () => {
        const toasts = page.locator('[data-sonner-toast]');
        const n = await toasts.count();
        for (let i = 0; i < n; i++) {
          const text = (await toasts.nth(i).textContent())?.trim() || '';
          if (text && JOIN_FAILURE_TOAST.test(text)) {
            throw new Error(`Dołączenie do gry nie powiodło się: ${text}`);
          }
        }
        if (await page.getByTestId('game-waiting-room').isVisible().catch(() => false)) return true;
        if (await page.locator('[data-testid$="-game"]').first().isVisible().catch(() => false)) return true;
        return false;
      },
      { timeout: 90_000, intervals: [400, 800, 1500, 2000] },
    )
    .toBeTruthy();
}

export async function joinCardGameFromInviteLink(page, joinUrl, gameTestId) {
  await openJoinRoomLink(page, joinUrl);
  try {
    await expectCardGameVisible(page, gameTestId, 90_000);
  } catch {
    const waiting = await page.getByText('Oczekiwanie na gracza').isVisible().catch(() => false);
    const inGame = await cardGameRoot(page, gameTestId).isVisible().catch(() => false);
    throw new Error(`Gość nie wszedł do gry (waiting=${waiting}, ui=${gameTestId}:${inGame})`);
  }
}

/** Dołączenie linkiem — pokój może zostać w oczekiwaniu (np. 2/3 przed startem). */
export async function joinCardGameInviteMaybeWaiting(page, joinUrl, gameType, seatedWaiting) {
  await openJoinRoomLink(page, joinUrl);
  const waiting = page.getByTestId('game-waiting-room');
  if (await waiting.isVisible().catch(() => false)) {
    await expectWaitingRoomSeated(page, gameType, seatedWaiting);
    return;
  }
  await expectCardGameVisible(page, cardGameTestId(gameType), 15_000);
}

const MAKAO_GAME = 'makao-game';

/** Makao — dobierz kartę (pełna tura bez zagrania karty). */
/** Lewa karciana — zagraj pierwszą dostępną kartę z ręki (lider lewy może wybrać dowolną). */
export async function playFirstTrickCard(page, gameTestId) {
  await expectCardGameOnTurn(page, gameTestId, 30_000);
  const root = cardGameRoot(page, gameTestId);
  const card = root.locator('button.min-w-\\[46px\\]:not([disabled])').first();
  await expect(card).toBeVisible({ timeout: 10_000 });
  await card.click();
  await expect(cardGameRoot(page, gameTestId).getByText('Twoja kolej', { exact: true }))
    .toBeHidden({ timeout: 30_000 })
    .catch(() => {});
}

/** Czy któraś ze stron ma turę w grze karcianej. */
export async function expectAnyPlayerOnTurn(pages, gameTestId, timeoutMs = 45_000) {
  await expect
    .poll(
      async () => {
        for (const p of pages) {
          const onTurn = await cardGameRoot(p, gameTestId)
            .getByText('Twoja kolej', { exact: true })
            .isVisible()
            .catch(() => false);
          if (onTurn) return true;
        }
        return false;
      },
      { timeout: timeoutMs, intervals: [500, 1000, 2000] },
    )
    .toBeTruthy();
}

const KIERKI_GAME = 'kierki-game';
const BRIDGE_GAME = 'bridge-game';

/** Brydż — na swojej turze licytacji: 1♣ jeśli brak oferty, inaczej pas. */
export async function bridgeAuctionTurn(page) {
  const root = cardGameRoot(page, BRIDGE_GAME);
  if (!(await root.isVisible().catch(() => false))) return;
  if (!(await root.getByText(/Licytacja/).isVisible({ timeout: 800 }).catch(() => false))) return;
  const pas = root.getByRole('button', { name: 'Pas' });
  if (!(await pas.isVisible({ timeout: 800 }).catch(() => false))) return;
  if (!(await pas.isEnabled().catch(() => false))) return;
  const hasHigh = await root.getByText(/najwyżej:/).isVisible().catch(() => false);
  if (!hasHigh) {
    const bid = root.getByRole('button', { name: '1♣', exact: true });
    if (await bid.isEnabled().catch(() => false)) {
      await bid.click();
      return;
    }
  }
  await pas.click();
}

/** Wszyscy kończą licytację (1♣ + trzy pasy) → widoczny kontrakt. */
export async function bridgeWaitPlayPhase(pages, timeoutMs = 120_000) {
  await expect
    .poll(
      async () => {
        for (const p of pages) {
          await bridgeAuctionTurn(p);
        }
        for (const p of pages) {
          const kontrakt = await cardGameRoot(p, BRIDGE_GAME)
            .getByText(/^Kontrakt:/)
            .isVisible()
            .catch(() => false);
          if (kontrakt) return true;
        }
        return false;
      },
      { timeout: timeoutMs, intervals: [500, 1000, 2000] },
    )
    .toBeTruthy();
}

/** Kierki — jeśli widoczna faza pass, zaznacz 3 karty i prześlij. */
export async function kierkiCompletePassPhase(page) {
  const root = cardGameRoot(page, KIERKI_GAME);
  if (!(await root.isVisible().catch(() => false))) return;
  const passBtn = root.getByRole('button', { name: 'Przekaż wybrane 3 karty' });
  if (!(await passBtn.isVisible({ timeout: 1500 }).catch(() => false))) return;
  const cards = root.locator('button.min-w-\\[46px\\]');
  if ((await cards.count()) < 3) return;
  await cards.nth(0).click();
  await cards.nth(1).click();
  await cards.nth(2).click();
  if (await passBtn.isEnabled().catch(() => false)) {
    await passBtn.click();
  }
}

/** Wszyscy gracze kończą pass → faza „Lewy” na którejś karcie. */
export async function kierkiWaitPlayPhase(pages, timeoutMs = 120_000) {
  await expect
    .poll(
      async () => {
        for (const p of pages) {
          await kierkiCompletePassPhase(p);
        }
        for (const p of pages) {
          const status = await cardGameRoot(p, KIERKI_GAME)
            .locator('p.text-center.text-xs')
            .textContent()
            .catch(() => '');
          if (status && /Lewy/.test(status) && !/Przekaż 3 karty/.test(status)) return true;
        }
        return false;
      },
      { timeout: timeoutMs, intervals: [500, 1000, 2000] },
    )
    .toBeTruthy();
}

function makaoHandCards(page) {
  return cardGameRoot(page, MAKAO_GAME).locator('button.min-w-\\[46px\\]');
}

export async function makaoDrawCard(page) {
  await expectCardGameOnTurn(page, MAKAO_GAME, 30_000);
  const root = cardGameRoot(page, MAKAO_GAME);
  const cards = makaoHandCards(page);
  await expect.poll(async () => cards.count(), { timeout: 25_000, intervals: [400, 800, 1500] }).toBeGreaterThan(0);
  const before = await cards.count();
  await root.getByRole('button', { name: 'Dobierz kartę' }).click();
  await expect
    .poll(async () => cards.count(), { timeout: 25_000, intervals: [400, 800, 1500] })
    .toBeGreaterThan(before);
}