// @ts-check
import { expect } from '@playwright/test';

/**
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<boolean>}
 */
export async function ensureAdminPanel(page) {
  await page.goto('/AdminPanel');
  const denied = page.getByRole('heading', { name: 'Brak dostępu' });
  if (await denied.isVisible({ timeout: 8000 }).catch(() => false)) {
    return false;
  }
  await expect(
    page.getByRole('navigation', { name: 'Nawigacja panelu administracyjnego' }),
  ).toBeVisible({ timeout: 30_000 });
  return true;
}

/**
 * @param {import('@playwright/test').Page} page
 * @param {string} buttonLabel — tekst przycisku w sidebarze (shortLabel ?? label)
 */
export async function openAdminSidebarTab(page, buttonLabel) {
  const nav = page.getByRole('navigation', { name: 'Nawigacja panelu administracyjnego' });
  await nav.scrollIntoViewIfNeeded().catch(() => {});
  let tab = nav.getByRole('button', { name: buttonLabel, exact: true });
  if ((await tab.count()) === 0) {
    const search = nav.getByRole('searchbox', { name: 'Szukaj sekcji panelu' });
    if (await search.isVisible().catch(() => false)) {
      await search.fill(buttonLabel);
      tab = nav.getByRole('button', { name: buttonLabel, exact: true });
    }
  }
  await tab.first().scrollIntoViewIfNeeded();
  await tab.first().click();
}

/** Treść zakładki ustawień (aktualizator VPS + formularz). */
export async function expectAdminSettingsTabContent(page) {
  await expect(page.getByRole('heading', { name: 'Ustawienia strony' })).toBeVisible({ timeout: 35_000 });
  // CardTitle renderuje się jako <div>, nie jako heading — szukamy po tekście.
  await expect(page.getByText('Aktualizacja aplikacji (VPS)')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('button', { name: /Zapisz ustawienia/i })).toBeVisible({ timeout: 20_000 });
}